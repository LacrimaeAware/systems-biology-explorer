function lac_equilibria(T, rho, viewName)
% LAC_EQUILIBRIA  Two-state TMG equilibrium curve and fixed-input slices.
% lac_equilibria(10,167.1,'curve') or lac_equilibria(10,167.1,'3d').
% lac_equilibria(2.5,70,'repression') plots the December repression sweep.
if nargin < 1, T = 10; end
if nargin < 2, rho = 167.1; end
if nargin < 3, viewName = 'curve'; end
validateattributes(T,{'numeric'},{'scalar','real','finite','nonnegative'});
validateattributes(rho,{'numeric'},{'scalar','real','finite','positive'});
validatestring(viewName,{'curve','3d','repression'});
alpha = 100;
beta = 0.123*T^0.6;
expression = @(x) alpha*(1+x.^2)./(rho+x.^2);
foldX = [];
if rho > 9
    d = sqrt((rho-1)*(rho-9));
    foldX = sqrt((rho-3+[-d,d])/2);
end
foldT = (foldX./expression(foldX)/0.123).^(1/0.6);
tMax = max([40, 1.08*T, 1.12*foldT]);
rootsX = roots([1,-alpha*beta,rho,-alpha*beta]);
isReal = abs(imag(rootsX)) < 1e-6*(1+abs(real(rootsX))) & real(rootsX) >= -1e-8;
rootsX = sort(max(0,real(rootsX(isReal))));
rootsX = rootsX([true; diff(rootsX) > 1e-6*(1+rootsX(2:end))]);
rootsY = expression(rootsX);
green = [0.20 0.40 0.30]; copper = [0.62 0.30 0.15];
figure('Color','w'); hold on
if strcmp(viewName,'repression')
    y = logspace(log10(.35),2,2400);
    x = beta*y;
    r = alpha./y + beta^2*y.*(alpha-y);
    unstable = 1-beta*2*alpha*x.*(r-1)./(r+x.^2).^2 < 0;
    stableR = r; stableR(unstable) = NaN;
    unstableR = r; unstableR(~unstable) = NaN;
    plot(stableR,y,'-','Color',green,'LineWidth',2)
    plot(unstableR,y,'--','Color',copper,'LineWidth',2)
    xline(rho,':'); set(gca,'YScale','log'); ylim([.35 135])
    xlim([min(20,rho), max([135,1.24*rho,beta^2*2500+18])])
    xlabel('Repression, \rho'); ylabel('Steady-state LacY (relative units)')
else
    boundaries = [0, foldX, alpha*0.123*tMax^0.6+2];
    for j = 1:numel(boundaries)-1
        x = linspace(boundaries(j),boundaries(j+1),600);
        y = expression(x); t = (x./y/0.123).^(1/0.6); keep = t <= tMax;
        color = green; style = '-';
        if j == 2 && ~isempty(foldX), color = copper; style = '--'; end
        if strcmp(viewName,'3d')
            plot3(t(keep),x(keep),log10(y(keep)),style,'Color',color,'LineWidth',2)
        else
            plot(t(keep),y(keep),style,'Color',color,'LineWidth',2)
        end
    end
    xlabel('External TMG (\muM)'); xlim([0 tMax])
    if strcmp(viewName,'3d')
        [v,z] = meshgrid([0 alpha*0.123*tMax^0.6],[-.46 2.12]);
        surf(T*ones(size(v)),v,z,'FaceColor',copper,'FaceAlpha',.15,'EdgeColor','none')
        ylabel('Internal TMG (scaled)'); zlabel('log_{10}(LacY)')
        view(42,22); rotate3d on
    else
        xline(T,':'); set(gca,'YScale','log'); ylim([.35 131])
        ylabel('Steady-state LacY (relative units)')
    end
end
for k = 1:numel(rootsX)
    x = rootsX(k); y = rootsY(k);
    detJ = 1-beta*2*alpha*x*(rho-1)/(rho+x^2)^2;
    mark = 'o'; color = green; state = 'stable';
    if detJ < -1e-6, mark = 'd'; color = copper; state = 'unstable'; end
    if abs(detJ) <= 1e-6, state = 'fold'; end
    fprintf('x = %.8g, LacY = %.8g, %s\n',x,y,state);
    if strcmp(viewName,'3d')
        plot3(T,x,log10(y),mark,'MarkerFaceColor',color,'Color',color)
    elseif strcmp(viewName,'repression')
        plot(rho,y,mark,'MarkerFaceColor',color,'Color',color)
    else
        plot(T,y,mark,'MarkerFaceColor',color,'Color',color)
    end
end
title(sprintf('TMG equilibrium branches, T = %g, \\rho = %g',T,rho))
grid on; box on
end
